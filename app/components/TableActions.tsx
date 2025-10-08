import { Button, Popconfirm, Dropdown } from "antd";
import { EditOutlined, DeleteOutlined, MoreOutlined } from "@ant-design/icons";
 import { useEffect, useState } from "react";
import { useLanguage } from "../context/languageContext";

interface TableActionsProps {
  record: any; // The current row data
  onEdit: (record: any) => void; // Function to handle edit action
  onDelete: (id: string) => void; // Function to handle delete action
  userPermissions: any; // User permissions (e.g., canEdit, canDelete)
  isMobile: boolean; // Whether the screen is mobile
  label: string; // like record.accountName ....
  locale: any;
}
export const TableActions = ({
  record,
  onEdit,
  onDelete,
  userPermissions,
  isMobile,
  label,
}: TableActionsProps) => {
 
    const { lang, t } = useLanguage();

  // Mobile: Use a dropdown for actions
  if (isMobile) {
    const menuItems = [
      ...(userPermissions?.Edit == 1
        ? [
            {
              key: "edit",
              label: (
                <div onClick={() => onEdit(record)}>
                  <EditOutlined /> {t.edit}
                </div>
              ),
            },
          ]
        : []),
      ...(userPermissions?.Remove == 1
        ? [
            {
              key: "remove",
              label: (
                <Popconfirm
                  title={t.delete}
                  description={`${t.deleteConfirm}`}
                  onConfirm={() => onDelete(record._id)}
                  okText={t.yes}
                  cancelText={t.no}>
                  <div>
                    <DeleteOutlined /> {t.remove}
                  </div>
                </Popconfirm>
              ),
            },
          ]
        : []),
    ];

    return (
      <Dropdown className='no_print' menu={{ items: menuItems }} trigger={["click"]}>
        <Button type='dashed' shape='circle' size='small' icon={<MoreOutlined />} />
      </Dropdown>
    );
  }

  // Desktop: Show separate buttons
  return (
    <>
      {userPermissions?.Remove == 1 && (
        <Popconfirm
          className='no_print'
          title={`${t.delete}`}
          description={`${t.deleteConfirm} "${label}"`}
          onConfirm={() => onDelete(record._id)}
          okText={t.yes}
          cancelText={t.no}>
          <Button
            id={record._id}
            title={t.remove + " " + label}
            style={{ marginLeft: 5 }}
            type='primary'
            danger
            shape='circle'
            size='small'
            icon={<DeleteOutlined />}
          />
        </Popconfirm>
      )}
      {userPermissions?.Edit == 1 && (
        <Button
          className='no_print'
          type='primary'
          shape='circle'
          size='small'
          style={{ marginLeft: 5 }}
          title={t.edit + " " + label}
          icon={<EditOutlined />}
          onClick={() => onEdit(record)}
        />
      )}
    </>
  );
};
